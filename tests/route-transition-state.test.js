import { describe, expect, it } from 'vitest';

import { getMoveSeconds } from '../src/utils/pageMoves.js';
import { DEFAULT_DEPTH_SETTINGS, getRouteMove } from '../src/utils/routeDepth.js';
import {
  canCompleteReturningCubeIntro,
  canStartRouteTransition,
  getRouteLockMs,
  isHomeEntryReady,
} from '../src/utils/routeTransition.js';

describe('route transition state', () => {
  it('accepts only the completion belonging to the current HOME entry', () => {
    expect(
      isHomeEntryReady({ pathname: '/', currentEntryKey: 'home-2', completedEntryKey: 'home-2' }),
    ).toBe(true);
    expect(
      isHomeEntryReady({ pathname: '/', currentEntryKey: 'home-2', completedEntryKey: 'home-1' }),
    ).toBe(false);
    expect(
      isHomeEntryReady({
        pathname: '/works',
        currentEntryKey: 'works-1',
        completedEntryKey: 'works-1',
      }),
    ).toBe(false);
  });

  it('blocks re-entry and navigation during the HOME intro', () => {
    expect(
      canStartRouteTransition({
        currentPath: '/',
        targetPath: '/works',
        isTransitioning: false,
        isCurrentHomeReady: false,
      }),
    ).toBe(false);
    expect(
      canStartRouteTransition({
        currentPath: '/',
        targetPath: '/works',
        isTransitioning: true,
        isCurrentHomeReady: true,
      }),
    ).toBe(false);
    expect(
      canStartRouteTransition({
        currentPath: '/',
        targetPath: '/works',
        isTransitioning: false,
        isCurrentHomeReady: true,
      }),
    ).toBe(true);
  });

  it('keeps the route lock longer than every page move', () => {
    for (const [from, to] of [
      ['/', '/works'],
      ['/links', '/secret'],
      ['/secret', '/'],
      [null, '/'],
    ]) {
      const seconds = getMoveSeconds({ ...DEFAULT_DEPTH_SETTINGS, ...getRouteMove(from, to) });
      expect(getRouteLockMs(seconds)).toBeGreaterThan(seconds * 1000);
    }
    expect(getRouteLockMs(0)).toBeGreaterThan(1000);
  });

  it('waits for both the return animation and opening sequence before enabling HOME', () => {
    expect(
      canCompleteReturningCubeIntro({
        isReturningFromWorks: true,
        isOpening: false,
        hasReturnAnimationCompleted: true,
      }),
    ).toBe(true);
    expect(
      canCompleteReturningCubeIntro({
        isReturningFromWorks: true,
        isOpening: true,
        hasReturnAnimationCompleted: true,
      }),
    ).toBe(false);
    expect(
      canCompleteReturningCubeIntro({
        isReturningFromWorks: true,
        isOpening: false,
        hasReturnAnimationCompleted: false,
      }),
    ).toBe(false);
  });
});
