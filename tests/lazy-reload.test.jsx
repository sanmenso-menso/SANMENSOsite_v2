// @vitest-environment jsdom
import React, { Suspense, act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

const missingFile = () => Promise.reject(new TypeError('Failed to fetch dynamically imported module'));
let container;
let root;
let reload;
/** エラー画面に任せた失敗を、jsdomが重ねて出力しないようにする。 */
const hush = (event) => event.preventDefault();

class Boundary extends React.Component {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    return this.state.failed ? 'エラー画面' : this.props.children;
  }
}

/** ページを開いた直後の状態から、loadersの部品をまとめて表示する。 */
const openPage = async (release, ...loaders) => {
  if (root) await act(async () => root.unmount());
  document.head.innerHTML = `<script type="module" src="/assets/index-${release}.js"></script>`;
  vi.resetModules();
  const { lazyWithReload } = await import('../src/utils/lazyWithReload.js');
  const parts = loaders.map((load) => lazyWithReload(load));
  root = createRoot(container);
  await act(async () => root.render(
    <Boundary><Suspense fallback="LOADING">{parts.map((Part, index) => <Part key={index} />)}</Suspense></Boundary>,
  ));
  return container.textContent;
};

beforeEach(() => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  reload = vi.fn();
  vi.stubGlobal('location', { ...window.location, reload });
  vi.spyOn(console, 'error').mockImplementation(() => {});
  window.addEventListener('error', hush);
  sessionStorage.clear();
  container = document.createElement('div');
  document.body.append(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  root = undefined;
  container.remove();
  window.removeEventListener('error', hush);
  document.head.innerHTML = '';
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

it('shows the page without reloading when its file loads', async () => {
  expect(await openPage('a', async () => ({ default: () => 'ページ' }))).toBe('ページ');
  expect(reload).not.toHaveBeenCalled();
});

it('reloads once, then shows the error if the same release fails again', async () => {
  expect(await openPage('a', missingFile)).toBe('LOADING');
  expect(reload).toHaveBeenCalledTimes(1);

  expect(await openPage('a', missingFile)).toBe('エラー画面');
  expect(reload).toHaveBeenCalledTimes(1);
});

it('recovers from the next release too, but never bounces between two releases', async () => {
  for (const release of ['a', 'b']) expect(await openPage(release, missingFile)).toBe('LOADING');
  expect(reload).toHaveBeenCalledTimes(2);

  for (const release of ['a', 'b', 'a']) expect(await openPage(release, missingFile)).toBe('エラー画面');
  expect(reload).toHaveBeenCalledTimes(2);
});

it('waits for a single reload when several files fail together', async () => {
  expect(await openPage('a', missingFile, missingFile)).toBe('LOADING');
  expect(reload).toHaveBeenCalledTimes(1);
});

it('keeps the current page when the browser is offline', async () => {
  vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
  expect(await openPage('a', missingFile)).toBe('エラー画面');
  expect(reload).not.toHaveBeenCalled();
});

it('does not reload when the attempt cannot be recorded', async () => {
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
    throw new DOMException('blocked', 'SecurityError');
  });
  expect(await openPage('a', missingFile)).toBe('エラー画面');
  expect(reload).not.toHaveBeenCalled();
});
