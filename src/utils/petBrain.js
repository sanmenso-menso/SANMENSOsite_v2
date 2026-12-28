import { DIVE_SECONDS } from './petDive.js';

/**
 * ぬむぬむとんかつの行動。DOMには触れず、経過時間とまわりの様子だけから次の状態を返す。
 *
 * riseは、メニューの上に出ている高さ。文字やボタンがあるところでは、重ならない高さまで
 * メニューの裏に潜る。obstaclesの高さ（low, high）はメニューの上端から測る。
 */
const GAP = 6;
const MIN_RISE = 20;
const SPOT_STEP = 8;
const WALK_SPEED = 62;
const DUCK_SPEED = 900;
const POP_SPEED = 300;
const POP_DELAY = 0.45;
const MOVE_AWAY_DELAY = 0.9;
const SLEEP_EVERY = 3;
const STROLL_CHANCE = 0.35;
/** 奥への寄り道は、何度か休んでから、ときどき。 */
const DIVE_CHANCE = 0.3;
const RESTS_BEFORE_DIVE = 2;
const HOLD_SECONDS = 4.5;
const HOPS_PER_SECOND = 2.5;
const RUN_HOPS_PER_SECOND = 4;
const HOP_HEIGHT = 0.18;
export const JUMP_SECONDS = 0.75;
/** 頭の上を調べる高さ。跳ねる分と「zzz…」の分を見込む。 */
export const HEADROOM = 0.25;

/** xの位置で、何にも重ならずに出せる高さ。ほとんど見えない高さなら0にする。 */
export const getOpenRise = (obstacles, x, { petWidth, petHeight }) => {
  let rise = petHeight;
  for (const { left, right, low, high } of obstacles) {
    if (high <= 0 || left >= x + petWidth + GAP || right <= x - GAP) continue;
    rise = Math.min(rise, low - GAP);
  }
  return rise < MIN_RISE ? 0 : rise;
};

/** 次に行く場所。全身を出せるところから選び、なければ一番高く出せるところにする。 */
export const choosePlace = (obstacles, stage, currentX, random = Math.random) => {
  const { minX, maxX, petWidth } = stage;
  const spots = [];
  for (let x = minX; x <= maxX; x += SPOT_STEP)
    spots.push({ x, rise: getOpenRise(obstacles, x, stage) });
  if (spots.length === 0) return minX;
  const best = Math.max(...spots.map(({ rise }) => rise));
  const open = spots.filter(({ rise }) => rise === best);
  const away = open.filter(({ x }) => Math.abs(x - currentX) > petWidth);
  const choices = away.length > 0 ? away : open;
  return choices[Math.min(choices.length - 1, Math.floor(random() * choices.length))].x;
};

export const createPetState = (x = 0) => ({
  x,
  target: x,
  facing: 1,
  mode: 'sit',
  modeTime: 0,
  modeLength: 1.2,
  rests: 0,
  rise: 0,
  clearTime: POP_DELAY,
  blockedTime: 0,
  jumpTime: JUMP_SECONDS,
  headroom: 0,
  holdTime: 0,
  diveRoute: null,
  restsSinceDive: 0,
});

const startMode = (state, mode, modeLength = Infinity) => ({
  ...state,
  mode,
  modeLength,
  modeTime: 0,
});

const startWalk = (state, obstacles, stage, random, canStroll = false) => {
  // 立てる場所が1つしかないページでも動きが出るよう、ときどき潜ったまま散歩する。
  const target =
    canStroll && random() < STROLL_CHANCE
      ? stage.minX + random() * (stage.maxX - stage.minX)
      : choosePlace(obstacles, stage, state.x, random);
  return {
    ...startMode(state, 'walk'),
    target,
    facing: target < state.x ? -1 : 1,
    blockedTime: 0,
  };
};

const startDive = (state, diveRoute) => ({
  ...startMode(state, 'dive', DIVE_SECONDS),
  diveRoute,
  restsSinceDive: 0,
  blockedTime: 0,
});

/** さわられたら跳び、話し終えるまでその場にいる。動くと「おやすみ」を押せなくなる。 */
export const startJump = (state) => ({
  ...startMode(state, 'sit', HOLD_SECONDS),
  jumpTime: 0,
  holdTime: HOLD_SECONDS,
});

/**
 * dt秒ぶん進める。
 * isResting: 「おやすみ」中。その場で顔の上半分だけ出して動かない。
 * isRunning: ページの移動中。まわりのページも動いているので、避けずにその場で走る。
 * isStill: 動きを減らす設定。歩かず、出入りも一瞬で済ませる。
 * canDive: 奥を歩ける、いまのページの裏側がある。
 * chooseRoute: 奥の行き先を選ぶ。見える場所がなければnullを返す。
 * isFocused: キーボードで選ばれている。隠れたままだと操作できないので全身を出す。
 */
export const stepPet = (previous, dt, options) => {
  const { stage, obstacles, random = Math.random } = options;
  const { isResting = false, isRunning = false, isStill = false, isFocused = false } = options;
  const { canDive = false, chooseRoute = () => null } = options;
  let state = {
    ...previous,
    modeTime: previous.modeTime + dt,
    jumpTime: Math.min(JUMP_SECONDS, previous.jumpTime + dt),
    holdTime: Math.max(0, previous.holdTime - dt),
    x: Math.min(stage.maxX, Math.max(stage.minX, previous.x)),
  };
  const openRise = getOpenRise(obstacles, state.x, stage);

  if (isResting) {
    if (state.mode !== 'rest') state = startMode(state, 'rest');
  } else if (state.mode === 'rest') {
    state = startMode(state, 'sit', 2);
  } else if (state.mode === 'dive') {
    // ページの移動や操作が始まったら、寄り道をやめてすぐ戻る。
    if (isRunning || isFocused || isStill || !canDive || state.modeTime >= DIVE_SECONDS)
      state = startMode(state, 'sit', 2);
  } else if (!isRunning && !isFocused && state.holdTime === 0) {
    const isBlocked = state.mode !== 'walk' && openRise < stage.petHeight;
    state.blockedTime = isBlocked ? state.blockedTime + dt : 0;
    if (state.blockedTime > MOVE_AWAY_DELAY) {
      const target = choosePlace(obstacles, stage, state.x, random);
      const isBetter = getOpenRise(obstacles, target, stage) > openRise;
      if (!isBetter) state.blockedTime = 0;
      else if (isStill) state = { ...state, x: target, target, blockedTime: 0 };
      else state = startWalk(state, obstacles, stage, random);
    }
    if (isStill) {
      if (state.mode !== 'sit') state = startMode(state, 'sit');
    } else if (state.mode === 'walk') {
      const distance = Math.min(stage.maxX, Math.max(stage.minX, state.target)) - state.x;
      const move = Math.min(Math.abs(distance), WALK_SPEED * dt);
      state.x += Math.sign(distance) * move;
      if (Math.abs(distance) - move < 0.5) {
        const rests = state.rests + 1;
        state.restsSinceDive += 1;
        state =
          rests % SLEEP_EVERY === 0
            ? startMode({ ...state, rests }, 'sleep', 7)
            : startMode({ ...state, rests }, 'sit', 2 + random() * 2.5);
      }
    } else if (state.modeTime > state.modeLength) {
      const wantsDive =
        canDive && state.restsSinceDive >= RESTS_BEFORE_DIVE && random() < DIVE_CHANCE;
      const route = wantsDive ? chooseRoute() : null;
      state = route
        ? startDive(state, route)
        : startWalk(state, obstacles, stage, random, true);
    }
  }

  const isDiving = state.mode === 'dive';
  let limit = stage.petHeight;
  if (isDiving) limit = 0;
  else if (isResting && !isFocused) limit *= stage.peekRatio;
  const isFree = isRunning || isFocused || state.jumpTime < JUMP_SECONDS;
  // 進む先も見て、文字に届く前に潜り始める。
  const ahead = state.mode === 'walk' ? state.facing * 14 : 0;
  const allowed = isFree
    ? limit
    : Math.min(
        limit,
        getOpenRise(obstacles, state.x, stage),
        getOpenRise(obstacles, state.x + ahead, stage),
      );
  if (isStill) {
    state.rise = allowed;
  } else if (allowed < state.rise) {
    state.rise = Math.max(allowed, state.rise - DUCK_SPEED * dt);
    state.clearTime = 0;
  } else if (allowed > state.rise) {
    state.clearTime = isFree ? POP_DELAY : state.clearTime + dt;
    if (state.clearTime >= POP_DELAY)
      state.rise = Math.min(allowed, state.rise + POP_SPEED * (isFree ? 3 : 1) * dt);
  }
  const reach = Math.min(
    getOpenRise(obstacles, state.x, { ...stage, petHeight: stage.petHeight * (1 + HEADROOM) }),
    getOpenRise(obstacles, state.x + ahead, { ...stage, petHeight: stage.petHeight * (1 + HEADROOM) }),
  );
  state.headroom = isFree ? HEADROOM : Math.max(0, reach - state.rise) / stage.petHeight;
  return state;
};

/** 足がないので、着地でつぶれ、跳ねると伸びて進む。liftは体の高さに対する割合。 */
export const getHopPose = (seconds, facing, { pace = HOPS_PER_SECOND, headroom = HEADROOM } = {}) => {
  const hop = Math.abs(Math.sin(seconds * Math.PI * pace));
  const stretch = (hop - 0.45) * 0.24;
  return {
    scaleX: 1 - stretch * 0.8,
    scaleY: 1 + stretch,
    spin: hop * 6 * facing,
    // 頭の上に文字があるときは、当たらない高さまでにする。
    lift: Math.min(hop * HOP_HEIGHT, headroom),
    wag: Math.sin(seconds * 9),
    isAsleep: false,
  };
};

/** 状態を、絵の伸び縮みと傾きに変える。 */
export const getPetPose = (state, seconds, { isRunning = false, isStill = false } = {}) => {
  if (isStill)
    return { scaleX: 1, scaleY: 1, spin: 0, lift: 0, wag: 0, isAsleep: state.mode === 'rest' };
  const jump = state.jumpTime / JUMP_SECONDS;
  if (jump < 1) {
    const air = Math.sin(jump * Math.PI);
    return {
      scaleX: 1 - air * 0.06,
      scaleY: 1 + air * 0.08,
     
      spin: jump * 360 * state.facing,
      lift: air * 0.7,
      wag: Math.sin(seconds * 18),
      isAsleep: false,
    };
  }
  if (isRunning || state.mode === 'walk') {
    return getHopPose(seconds, state.facing, {
      pace: isRunning ? RUN_HOPS_PER_SECOND : HOPS_PER_SECOND,
      headroom: state.headroom,
    });
  }
  const isAsleep = state.mode === 'sleep' || state.mode === 'rest';
  // 「おやすみ」中は、動きを止めたい人のために完全に止める。
  if (state.mode === 'rest')
    return { scaleX: 1, scaleY: 1, spin: 0, lift: 0, wag: 0, isAsleep };
  const breath = Math.sin(seconds * (isAsleep ? 1.8 : 3.4)) * (isAsleep ? 0.03 : 0.018);
  return {
    scaleX: (isAsleep ? 1.04 : 1) - breath,
    scaleY: (isAsleep ? 0.9 : 1) + breath,
   
    spin: 0,
    lift: 0,
    wag: isAsleep ? 0 : Math.sin(seconds * 7),
    isAsleep,
  };
};
