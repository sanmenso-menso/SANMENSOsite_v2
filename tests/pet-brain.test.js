import { describe, expect, it } from 'vitest';
import {
  JUMP_SECONDS,
  choosePlace,
  createPetState,
  getOpenRise,
  getPetPose,
  startJump,
  stepPet,
} from '../src/utils/petBrain.js';

const stage = { minX: 10, maxX: 310, petWidth: 80, petHeight: 80, peekRatio: 0.5 };
const text = (left, right, low, high = low + 20) => ({ left, right, low, high });
const run = (state, seconds, options = {}) => {
  const seen = [];
  for (let time = 0; time < seconds; time += 1 / 60) {
    state = stepPet(state, 1 / 60, { stage, obstacles: [], random: () => 0.5, ...options });
    seen.push(state);
  }
  return { state, seen };
};

describe('pet brain', () => {
  it('rises only below whatever is above the dock', () => {
    expect(getOpenRise([], 100, stage)).toBe(80);
    expect(getOpenRise([text(120, 200, 50)], 100, stage)).toBe(44);
    expect(getOpenRise([text(120, 200, 10)], 100, stage)).toBe(0);
    expect(getOpenRise([text(120, 200, -40, -20)], 100, stage)).toBe(80);
    expect(getOpenRise([text(300, 380, 0)], 100, stage)).toBe(80);
  });

  it('prefers a place where the whole body fits', () => {
    const obstacles = [text(0, 260, 5)];
    for (const random of [0, 0.5, 0.999]) {
      const x = choosePlace(obstacles, stage, 10, () => random);
      expect(getOpenRise(obstacles, x, stage)).toBe(80);
    }
  });

  it('never covers text while it walks, sits and sleeps', () => {
    const obstacles = [text(150, 220, 30)];
    const { seen } = run(createPetState(10), 60, { obstacles });
    expect(new Set(seen.map(({ mode }) => mode))).toEqual(new Set(['sit', 'walk', 'sleep']));
    for (const state of seen) {
      const { lift } = getPetPose(state, 0.2);
      const overlaps = state.x < 220 && state.x + stage.petWidth > 150;
      if (overlaps) expect(state.rise + lift * stage.petHeight).toBeLessThanOrEqual(30);
    }
  });

  it('ducks and then moves away when a page scrolls text onto it', () => {
    const { state } = run(createPetState(10), 1);
    expect(state.rise).toBe(80);
    const obstacles = [text(0, 140, 0)];
    expect(run(state, 0.12, { obstacles }).state.rise).toBe(0);
    const later = run(state, 8, { obstacles }).state;
    expect(later.x).toBeGreaterThan(140);
    expect(later.rise).toBe(80);
  });

  it('stays put and motionless while it is resting', () => {
    const { state } = run(createPetState(100), 1);
    const { state: resting } = run(state, 20, { isResting: true });
    expect(resting).toMatchObject({ x: state.x, rise: 40, mode: 'rest' });
    expect(getPetPose(resting, 1)).toEqual(getPetPose(resting, 2.3));
    expect(run(resting, 1).state.mode).not.toBe('rest');
  });

  it('does not walk or animate with reduced motion, but still avoids text', () => {
    const { state } = run(createPetState(10), 20, { isStill: true });
    expect(state).toMatchObject({ x: 10, rise: 80, mode: 'sit' });
    const obstacles = [text(0, 140, 0)];
    const { seen } = run(state, 3, { isStill: true, obstacles });
    expect(seen[0].rise).toBe(0);
    expect(seen.at(-1).x).toBeGreaterThan(140);
    expect(getPetPose(state, 1, { isStill: true })).toEqual(
      getPetPose(state, 2, { isStill: true }),
    );
  });

  it('comes out for keyboard focus even where it would hide', () => {
    const obstacles = [text(0, 400, 0)];
    expect(run(createPetState(10), 2, { obstacles }).state.rise).toBe(0);
    expect(run(createPetState(10), 2, { obstacles, isFocused: true }).state.rise).toBe(80);
  });

  it('wakes up and spins once when it is poked', () => {
    const { state } = run({ ...createPetState(10), mode: 'sleep', modeLength: 7 }, 1);
    const jumping = startJump(state);
    expect(jumping.mode).toBe('sit');
    expect(getPetPose(run(jumping, 0.3).state, 1).spin).not.toBe(0);
    const { state: landed } = run(jumping, 4);
    expect(getPetPose(run(jumping, JUMP_SECONDS + 0.1).state, 1).spin).toBe(0);
    expect(landed.x).toBe(jumping.x);
  });
});
