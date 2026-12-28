import { describe, expect, it } from 'vitest';
import { createPetState, stepPet } from '../src/utils/petBrain.js';
import { DIVE_SECONDS, chooseDiveRoute, getDivePlace } from '../src/utils/petDive.js';

const viewport = { width: 1200, height: 800 };
const route = { side: 1, reach: 0.36, farScale: 0.45 };
const at = (seconds, side = 1) =>
  getDivePlace(seconds, { startX: 700, groundY: 700, route: { ...route, side }, viewport });
const stage = { minX: 10, maxX: 310, petWidth: 80, petHeight: 80, peekRatio: 0.5 };
const step = (state, options = {}) =>
  stepPet(state, 1 / 60, {
    stage,
    obstacles: [],
    random: () => 0.1,
    canDive: true,
    chooseRoute: () => route,
    ...options,
  });
const diveFrom = (state) => {
  for (let frame = 0; frame < 60 * 60 && state.mode !== 'dive'; frame++) state = step(state);
  return state;
};

describe('pet dive', () => {
  it('leaves from the dock, gets smaller, and comes back to the same place', () => {
    const start = at(0.31);
    const far = at(DIVE_SECONDS / 2);
    const end = at(DIVE_SECONDS - 0.01);
    for (const place of [start, end]) {
      expect(place.scale).toBeCloseTo(1, 1);
      expect(place.x).toBeCloseTo(700, -1);
      expect(place.y).toBeCloseTo(700, -1);
      expect(place.rise).toBeLessThan(0.1);
    }
    expect(far.scale).toBeLessThan(0.5);
    expect(far.y).toBeLessThan(start.y);
    expect(at(0)).toBeNull();
    expect(at(DIVE_SECONDS)).toBeNull();
  });

  it('moves without jumps and stays on the screen on both sides', () => {
    for (const side of [1, -1]) {
      let previous = null;
      for (let time = 0.31; time < DIVE_SECONDS; time += 1 / 60) {
        const place = at(time, side);
        expect(place.x).toBeGreaterThan(0);
        expect(place.x).toBeLessThan(viewport.width);
        if (previous)
          expect(Math.hypot(place.x - previous.x, place.y - previous.y)).toBeLessThan(8);
        previous = place;
      }
    }
  });

  it('only goes where it can be seen', () => {
    const size = { groundY: 700, petWidth: 100, petHeight: 100, viewport };
    const chosen = chooseDiveRoute(
      size,
      ({ right }) => right < 600,
      () => 0.5,
    );
    expect(chosen.side).toBe(-1);
    expect(chooseDiveRoute(size, () => false)).toBeNull();
  });

  it('hides from the dock during the dive and pops up again afterwards', () => {
    let state = diveFrom(createPetState(100));
    expect(state.mode).toBe('dive');
    const { x } = state;
    for (let frame = 0; frame < 30; frame++) state = step(state);
    expect(state.rise).toBe(0);
    for (let frame = 0; frame < DIVE_SECONDS * 60 + 30; frame++) state = step(state);
    expect(state).toMatchObject({ mode: 'sit', x });
    expect(state.rise).toBeGreaterThan(0);
  });

  it('comes back at once when the page moves, it gets focus, or motion is reduced', () => {
    const state = diveFrom(createPetState(100));
    for (const reason of [
      { isRunning: true },
      { isFocused: true },
      { isStill: true },
      { isResting: true },
      { canDive: false },
    ])
      expect(step(state, reason).mode).not.toBe('dive');
  });

  it('never starts when there is nowhere to go or motion is reduced', () => {
    for (const reason of [{ canDive: false }, { isStill: true }, { chooseRoute: () => null }]) {
      let state = createPetState(100);
      for (let frame = 0; frame < 60 * 60; frame++) {
        state = step(state, reason);
        expect(state.mode).not.toBe('dive');
      }
    }
  });
});
