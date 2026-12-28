// @vitest-environment jsdom
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { AnimatePresence, motionValue } from 'framer-motion';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import BoxStage from '../src/components/BoxStage.jsx';
import ContactHeader from '../src/components/ContactHeader.jsx';
import MagicCube from '../src/components/MagicCube.jsx';
import RouteSheet from '../src/components/RouteSheet.jsx';
import WorkFilterCube from '../src/components/WorkFilterCube.jsx';
import { RouteDepthContext, useIsMoving } from '../src/RouteDepthContext.js';

let container;
let root;
let base;

const Site = ({ depth, page, children }) => {
  const isMoving = useIsMoving(depth.progress, depth.moveId);
  return (
    <RouteDepthContext.Provider value={{ ...depth, isMoving }}>
      <BoxStage />
      <AnimatePresence>
        <RouteSheet key={page} background="#fff">
          {children}
        </RouteSheet>
      </AnimatePresence>
    </RouteDepthContext.Provider>
  );
};
const show = (page, depth, children = page) =>
  act(async () =>
    root.render(
      <Site page={page} depth={{ ...base, ...depth }}>
        {children}
      </Site>,
    ),
  );
const getLayer = (name) => container.querySelector(`[data-route-layer="${name}"]`);
/** framer-motionは、去り終えたページを次のコマで消す。 */
const setProgress = (value) =>
  act(async () => {
    base.progress.stop();
    base.progress.set(value);
    await new Promise((resolve) => setTimeout(resolve, 60));
  });

beforeEach(() => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  base = {
    strength: 1,
    seconds: 60,
    move: 'fade',
    from: 0,
    to: 0,
    moveId: 0,
    exitScrollY: 0,
    hole: undefined,
    progress: motionValue(1),
  };
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
});

it('去るページは、元のスクロール位置のまま手前の仕切りとして残る', async () => {
  await show('works');
  await show('links', { move: 'deeper', from: 1, to: 4, moveId: 1, exitScrollY: 480 });
  expect(getLayer('current').textContent).toBe('links');
  expect(getLayer('exiting').textContent).toBe('works');
  expect(getLayer('exiting').getAttribute('aria-hidden')).toBe('true');
  expect(Number(getLayer('exiting').style.zIndex)).toBeGreaterThan(
    Number(getLayer('current').style.zIndex),
  );
  expect(getLayer('exiting').querySelector('[data-route-content]').style.top).toBe('-480px');
  expect(container.querySelector('[data-box-interior]')).not.toBeNull();
});

it('移動が終わると、去ったページと箱が消え、来たページに変形が残らない', async () => {
  await show('works');
  await show('links', { move: 'deeper', from: 1, to: 4, moveId: 1 });
  await setProgress(0.4);
  expect(getLayer('current').firstChild.style.transform).toMatch(/scale/);
  expect(getLayer('exiting').firstChild.style.clipPath).toMatch(/^polygon\(evenodd/);
  await setProgress(1);
  expect(getLayer('exiting')).toBeNull();
  expect(container.querySelector('[data-box-interior]')).toBeNull();
  const { transform, willChange, clipPath } = getLayer('current').firstChild.style;
  expect([transform, willChange, clipPath]).toEqual(['', '', '']);
});

it('HOMEとWORKSの間では、1つのCubeだけがページの外を飛ぶ', async () => {
  const onIntroComplete = vi.fn();
  const home = (
    <MagicCube
      onSelect={() => {}}
      onIntroComplete={onIntroComplete}
      entryKey="home"
      isOpening={false}
    />
  );
  const works = <WorkFilterCube category="music" />;
  const getVisibility = (name) =>
    container.querySelector(`[data-shared-cube="${name}"]`)?.style.visibility;
  const getFlight = () => document.querySelector('[data-cube-flight]');

  await show('works', {}, works);
  expect(getVisibility('works')).toBe('');
  expect(getFlight()).toBeNull();

  await show('home', { move: 'shallower', from: 1, to: 0, moveId: 1 }, home);
  await setProgress(0.5);
  expect([getVisibility('works'), getVisibility('home')]).toEqual(['hidden', 'hidden']);
  expect(getFlight().getAttribute('aria-hidden')).toBe('true');
  expect([...getFlight().querySelectorAll('button')].every((face) => face.disabled)).toBe(true);
  expect(onIntroComplete).not.toHaveBeenCalled();

  await setProgress(1);
  expect(getVisibility('home')).toBe('');
  expect(getFlight()).toBeNull();
  expect(onIntroComplete).toHaveBeenCalledWith('home');

  await show('works', { move: 'deeper', from: 0, to: 1, moveId: 2 }, works);
  await setProgress(0.5);
  expect([getVisibility('works'), getVisibility('home')]).toEqual(['hidden', 'hidden']);
  await setProgress(1);
  expect(getVisibility('works')).toBe('');
  expect(getFlight()).toBeNull();
});

it('ほかのページとの間では、Cubeは飛ばずページと一緒に動く', async () => {
  await show('works', {}, <WorkFilterCube category="all" />);
  await show('links', { move: 'deeper', from: 1, to: 4, moveId: 1 });
  expect(container.querySelector('[data-shared-cube="works"]').style.visibility).toBe('');
  expect(document.querySelector('[data-cube-flight]')).toBeNull();
});

it('動きのない切り替えでは、箱を見せず、ページも変形しない', async () => {
  await show('works');
  await show('links', { moveId: 1 });
  expect(container.querySelector('svg')).toBeNull();
  for (const layer of container.querySelectorAll('[data-route-layer]'))
    expect(layer.firstChild.style.transform).toBe('');
});

it('登場の演出は、紙をくぐり終えてから始まり、去る間も巻き戻らない', async () => {
  const getText = () => container.querySelector('[aria-label="もっと"] > div');
  const isArrived = (name) => getLayer(name).dataset.routeArrived;
  const settle = () => act(async () => new Promise((resolve) => setTimeout(resolve, 2300)));
  const page = <ContactHeader />;

  await show('works');
  await show('contact', { move: 'deeper', from: 1, to: 3, moveId: 1 }, page);
  await setProgress(0.6);
  await settle();
  expect(isArrived('current')).toBe('false');
  expect(getText().style.opacity).toBe('0');

  await setProgress(0.75);
  await settle();
  expect(isArrived('current')).toBe('true');
  expect(getText().style.opacity).toBe('1');

  await show('links', { move: 'deeper', from: 3, to: 4, moveId: 2 });
  await setProgress(0.5);
  expect([isArrived('current'), isArrived('exiting')]).toEqual(['false', 'true']);
  expect(getText().style.opacity).toBe('1');
});

it('HOMEのCubeは、紙をくぐり終えるまで登場も操作の準備もしない', async () => {
  const onIntroComplete = vi.fn();
  const home = (
    <MagicCube
      onSelect={() => {}}
      onIntroComplete={onIntroComplete}
      entryKey="home"
      isOpening={false}
    />
  );
  const getOpacity = () =>
    Number(container.querySelector('[data-shared-cube="home"]').firstChild.style.opacity);

  await show('links');
  await show('home', { move: 'shallower', from: 4, to: 0, moveId: 1 }, home);
  await setProgress(0.8);
  await act(async () => new Promise((resolve) => setTimeout(resolve, 600)));
  expect(getOpacity()).toBe(0);

  await setProgress(0.9);
  await act(async () => new Promise((resolve) => setTimeout(resolve, 2900)));
  expect(getOpacity()).toBe(1);
  expect(onIntroComplete).toHaveBeenCalledWith('home');
}, 10000);
