// @vitest-environment jsdom
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { AnimatePresence, motionValue } from 'framer-motion';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import MagicCube from '../src/components/MagicCube.jsx';
import MoveStage from '../src/components/MoveStage.jsx';
import RouteSheet from '../src/components/RouteSheet.jsx';
import WorkFilterCube from '../src/components/WorkFilterCube.jsx';
import { RouteDepthContext, useIsMoving } from '../src/RouteDepthContext.js';
import { DEFAULT_DEPTH_SETTINGS } from '../src/utils/routeDepth.js';

let container;
let root;
let base;

const Site = ({ depth, page, children }) => {
  const isMoving = useIsMoving(depth.progress, depth.moveId);
  return (
    <RouteDepthContext.Provider value={{ ...depth, isMoving }}>
      <MoveStage />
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
    ...DEFAULT_DEPTH_SETTINGS,
    seconds: 60,
    move: 'fade',
    from: 0,
    to: 0,
    moveId: 0,
    exitScrollY: 0,
    hole: undefined,
    backgrounds: ['#f2f5f3', '#ffffff'],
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

it('去るページは、移動が終わるまで元のスクロール位置のまま残る', async () => {
  await show('works');
  await show('links', { move: 'dash', from: 1, to: 4, moveId: 1, exitScrollY: 480 });
  expect(getLayer('current').textContent).toBe('links');
  expect(getLayer('exiting').textContent).toBe('works');
  expect(getLayer('exiting').getAttribute('aria-hidden')).toBe('true');
  expect(getLayer('exiting').querySelector('[data-route-content]').style.top).toBe('-480px');
});

it('動いている間は、紙を敷かずに中身だけを、ページの色が混ざる空間に浮かべる', async () => {
  await show('works');
  await show('links', { move: 'dash', from: 1, to: 4, moveId: 1 });
  await setProgress(0.4);
  const world = container.querySelector('[data-move-world]');
  expect(world.style.backgroundColor).toBe('rgb(242, 245, 243)');
  expect(Number(world.firstChild.style.opacity)).toBeCloseTo(0.4, 1);
  for (const name of ['current', 'exiting'])
    expect(getLayer(name).firstChild.firstChild.style.visibility).toBe('hidden');
  await setProgress(1);
  expect(getLayer('current').firstChild.firstChild.style.visibility).toBe('');
});

it('下へスクロールした所へ戻るときは、いま見えている範囲の真ん中を基準に動かす', async () => {
  await show('contact');
  window.scrollY = 300;
  try {
    await show('links', { move: 'dash', from: 3, to: 4, moveId: 1 });
    await setProgress(0.4);
    const middle = window.innerHeight / 2;
    expect(getLayer('current').firstChild.style.transformOrigin).toBe(`50% ${300 + middle}px`);
    expect(getLayer('exiting').style.top).toBe('300px');
    expect(getLayer('exiting').firstChild.style.transformOrigin).toBe(`50% ${middle}px`);
  } finally {
    window.scrollY = 0;
  }
});

it('ページの間の移動と、宇宙へ出る移動では、穴の縁を描かない', async () => {
  const getRim = () => container.querySelector('[data-hole-rim]');
  await show('links');
  await show('home', { move: 'dash', from: 4, to: 0, moveId: 1 });
  expect(getRim()).toBeNull();
  await setProgress(1);
  await show('secret', { move: 'through', from: 4, to: 5, moveId: 2 });
  expect(getRim()).toBeNull();
});

it('移動が終わると、去ったページと空間が消え、来たページに変形が残らない', async () => {
  await show('works');
  await show('links', { move: 'dash', from: 1, to: 4, moveId: 1 });
  await setProgress(0.4);
  expect(getLayer('current').firstChild.style.transform).toMatch(/matrix3d/);
  await setProgress(1);
  expect(getLayer('exiting')).toBeNull();
  expect(container.querySelector('[data-move-world]')).toBeNull();
  const board = getLayer('current').firstChild;
  const { transform, willChange, clipPath, filter } = board.style;
  expect([transform, willChange, clipPath, filter]).toEqual(['', '', '', '']);
  expect(board.lastChild.style.filter).toBe('');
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

  await show('home', { move: 'dash', from: 1, to: 0, moveId: 1 }, home);
  await setProgress(0.5);
  expect([getVisibility('works'), getVisibility('home')]).toEqual(['hidden', 'hidden']);
  expect(getFlight().getAttribute('aria-hidden')).toBe('true');
  expect([...getFlight().querySelectorAll('button')].every((face) => face.disabled)).toBe(true);
  expect(onIntroComplete).not.toHaveBeenCalled();

  await setProgress(1);
  expect(getVisibility('home')).toBe('');
  expect(getFlight()).toBeNull();
  expect(onIntroComplete).toHaveBeenCalledWith('home');

  await show('works', { move: 'dash', from: 0, to: 1, moveId: 2 }, works);
  await setProgress(0.5);
  expect([getVisibility('works'), getVisibility('home')]).toEqual(['hidden', 'hidden']);
  await setProgress(1);
  expect(getVisibility('works')).toBe('');
  expect(getFlight()).toBeNull();
});

it('ほかのページとの間では、Cubeは飛ばずページと一緒に動く', async () => {
  await show('works', {}, <WorkFilterCube category="all" />);
  await show('links', { move: 'dash', from: 1, to: 4, moveId: 1 });
  expect(container.querySelector('[data-shared-cube="works"]').style.visibility).toBe('');
  expect(document.querySelector('[data-cube-flight]')).toBeNull();
});

it('動きのない切り替えでは、空間を敷かず、ページも変形しない', async () => {
  await show('works');
  await show('links', { moveId: 1 });
  expect(container.querySelector('[data-move-world]')).toBeNull();
  for (const layer of container.querySelectorAll('[data-route-layer]'))
    expect(layer.firstChild.style.transform).toBe('');
});
