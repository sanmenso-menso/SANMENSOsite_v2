import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useIsPresent, useReducedMotion } from 'framer-motion';
import { PET_DRAWING } from '../data/petDrawing';
import { NUMUNUMU_TEXT, useNumunumu } from '../NumunumuContext';
import { createAnimationLoop } from '../utils/animation-loop';
import { HEADROOM, createPetState, getHopPose, getPetPose, startJump, stepPet } from '../utils/petBrain';
import { chooseDiveRoute, getDivePlace } from '../utils/petDive';
import { getMoveLeap } from '../utils/petLeap';
import { createPetFigure } from '../utils/petFigure';
import { findPetObstacles, isPageOpen } from '../utils/petObstacles';
import PetFigure from './PetFigure';
import './Pet.css';

// 基本は名前を言い、5回に1回だけ短く鳴く。
const VOICES = [NUMUNUMU_TEXT, NUMUNUMU_TEXT, NUMUNUMU_TEXT, NUMUNUMU_TEXT, 'ぬむ！'];
const SPEECH_MS = 4000;
const SCAN_SECONDS = 0.15;
const REST_KEY = 'pet-resting';

const readResting = () => {
  try {
    return window.localStorage.getItem(REST_KEY) === 'true';
  } catch {
    return false;
  }
};

const saveResting = (isResting) => {
  try {
    if (isResting) window.localStorage.setItem(REST_KEY, 'true');
    else window.localStorage.removeItem(REST_KEY);
  } catch {
    // 保存できない環境では、開いている間だけ覚えておく。
  }
};


/**
 * メニューの上に住む、ぬむぬむとんかつ。NavigationDockの中に置く。
 * travelはページの移動中だけ渡される移動の情報、spotRefは穴へ飛び込むPetLeapに渡す足元の位置。
 * 絵は data/petDrawing.js、行動は utils/petBrain.js、避けるものは utils/petObstacles.js が決める。
 */
const Pet = ({ travel = null, spotRef = null }) => {
  const isStill = Boolean(useReducedMotion());
  const isPresent = useIsPresent();
  const { isNumunumuMode } = useNumunumu();
  const [isResting, setIsResting] = useState(readResting);
  const [voice, setVoice] = useState(null);
  const [isAsleep, setIsAsleep] = useState(false);
  const [depth, setDepth] = useState(null);
  const stageRef = useRef(null);
  const petRef = useRef(null);
  const touchRef = useRef(null);
  const figureRef = useRef(null);
  const diverRef = useRef(null);
  const stateRef = useRef(null);
  const pokesRef = useRef(0);
  // /secretから戻るときは、PetLeapが前と同じ場所に着地してから入れ替わる。
  const [lastSpot] = useState(() => spotRef?.current ?? null);
  const isPresentRef = useRef(true);
  const optionsRef = useRef({ travel, isResting, isStill });

  useEffect(() => {
    optionsRef.current = { travel, isResting, isStill };
  }, [travel, isResting, isStill]);

  // /secretへ進むときはPetLeapが続きを演じるので、メニューと一緒に薄くならず、すぐ入れ替わる。
  useLayoutEffect(() => {
    isPresentRef.current = isPresent;
    if (!isPresent && spotRef?.current) petRef.current.style.visibility = 'hidden';
  }, [isPresent, spotRef]);

  useEffect(() => {
    let pointer = null;
    let obstacles = [];
    let depthSlot = null;
    let scanTime = SCAN_SECONDS;
    const drawPet = createPetFigure(figureRef.current);
    let diver = null;
    const follow = (event) => {
      pointer = { x: event.clientX, y: event.clientY };
    };

    const draw = (elapsed, now) => {
      const root = document.getElementById('root');
      // 作品の詳細などを開いている間は、裏で動かない。
      if (root?.inert || !isPresentRef.current) return;
      const dt = elapsed / 1000;
      const seconds = now / 1000;
      // 「ねる」中は、ページの移動でも動かさない。
      const { travel, ...settings } = optionsRef.current;
      const isLeaping = travel !== null && !settings.isResting && !settings.isStill;
      const options = { ...settings, isRunning: isLeaping };
      const box = stageRef.current.getBoundingClientRect();
      const petWidth = petRef.current.offsetWidth;
      const petHeight = touchRef.current.offsetHeight;
      const inset = petWidth * 0.2;
      const stage = {
        minX: inset,
        maxX: Math.max(inset, box.width - petWidth - inset),
        petWidth,
        petHeight,
        peekRatio: PET_DRAWING.peekRatio,
      };
      stateRef.current ??= createPetState(
        lastSpot ? lastSpot.x - box.left - petWidth / 2 : stage.maxX,
      );

      scanTime += dt;
      if (scanTime >= SCAN_SECONDS && travel === null) {
        scanTime = 0;
        const area = {
          left: box.left,
          right: box.right,
          top: box.bottom - petHeight * (1 + HEADROOM) - 10,
          bottom: box.bottom,
        };
        const layer = document.querySelector('[data-route-layer="current"]');
        depthSlot = layer?.querySelector('[data-pet-depth]') ?? null;
        obstacles = findPetObstacles(layer, area).map((rect) => ({
          left: rect.left - box.left,
          right: rect.right - box.left,
          low: box.bottom - rect.bottom,
          high: box.bottom - rect.top,
        }));
      }

      const viewport = {
        width: document.documentElement.clientWidth,
        height: window.innerHeight,
      };
      const state = stepPet(stateRef.current, dt, {
        ...options,
        stage,
        obstacles,
        canDive: depthSlot !== null,
        chooseRoute: () => {
          const content = document.querySelector('[data-route-layer="current"] [data-route-content]');
          return chooseDiveRoute(
            { groundY: box.bottom, petWidth, petHeight, viewport },
            (area) => isPageOpen(content, area),
          );
        },
        isFocused: petRef.current.querySelector(':focus-visible') !== null,
      });
      stateRef.current = state;
      const leap =
        isLeaping &&
        getMoveLeap(travel.progress.get(), seconds, {
          isDeeper: travel.to > travel.from,
          facing: state.facing,
          viewportHeight: viewport.height,
        });
      const pose = leap || getPetPose(state, seconds, options);
      const lift = leap ? leap.lift : pose.lift * petHeight;

      const pet = petRef.current;
      const y = petHeight - state.rise - lift;
      pet.style.transform = `translate(${state.x.toFixed(1)}px, ${y.toFixed(1)}px)`;
      // 裏に隠れている間も、キーボードでは選べるようにしておく。
      const isReturning = travel?.move === 'return' && lastSpot && !settings.isResting;
      pet.style.visibility = isReturning ? 'hidden' : 'visible';
      // 深く潜っているときは、「ねる」がメニューに隠れない高さまで上げる。
      pet.style.setProperty('--pet-risen', `${Math.max(0, state.rise).toFixed(1)}px`);
      pet.dataset.petMode = isLeaping ? 'leap' : state.mode;

      const faceX = box.left + state.x + petWidth / 2;
      if (spotRef) spotRef.current = settings.isResting ? null : { x: faceX, y: box.bottom };
      const isLooking = pointer && state.mode !== 'walk' && !isLeaping;
      const lookTo = (x, y) => Math.atan2(pointer.y - y, pointer.x - x);
      const ahead = state.facing > 0 ? 0 : Math.PI;
      drawPet(pose, seconds, {
        look: isLooking ? lookTo(faceX, box.bottom - state.rise + petHeight * 0.45) : ahead,
        isFrozen: options.isStill || state.mode === 'rest',
      });

      // 奥にいる間だけ、ページの裏側にもう1つの体を置いて動かす。
      setDepth(state.mode === 'dive' ? depthSlot : null);
      const place =
        state.mode === 'dive' &&
        getDivePlace(state.modeTime, {
          startX: faceX,
          groundY: box.bottom,
          route: state.diveRoute,
          viewport,
        });
      const element = diverRef.current;
      if (!element) diver = null;
      else if (diver?.element !== element)
        diver = { element, draw: createPetFigure(element.querySelector('svg')) };
      if (diver) {
        element.style.visibility = place ? 'visible' : 'hidden';
        if (place) {
          const hop = place.isHopping
            ? getHopPose(seconds, place.facing)
            : getPetPose({ ...state, mode: 'sit' }, seconds);
          element.style.transform =
            `translate(${(place.x - petWidth / 2).toFixed(1)}px, ${(place.y - petHeight).toFixed(1)}px) ` +
            `scale(${place.scale.toFixed(3)})`;
          element.firstElementChild.style.transform = `translateY(${((1 - place.rise - hop.lift) * petHeight).toFixed(1)}px)`;
          diver.draw(hop, seconds, {
            look: place.facing > 0 ? 0 : Math.PI,
            isBack: place.isBack,
          });
        }
      }
      setIsAsleep(!options.isRunning && state.mode === 'sleep' && state.rise >= petHeight && state.headroom > 0.2);
    };

    const loop = createAnimationLoop(draw, {
      // 動かないときは、避けるものを調べる回数だけにする。
      fps: () => (optionsRef.current.isStill || optionsRef.current.isResting ? 5 : 60),
    });
    window.addEventListener('pointermove', follow, { passive: true });
    return () => {
      loop.dispose();
      window.removeEventListener('pointermove', follow);
    };
  }, [lastSpot, spotRef]);

  const speak = (text) => {
    if (!isStill && stateRef.current) stateRef.current = startJump(stateRef.current);
    setVoice({ text });
  };

  useEffect(() => {
    if (isNumunumuMode) speak(NUMUNUMU_TEXT);
    // 隠し機能が始まった瞬間だけ鳴く。
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isNumunumuMode]);

  useEffect(() => {
    if (!voice) return undefined;
    let timer = 0;
    const hide = () => {
      // 「ねる」を押そうとしている間は消さない。
      if (petRef.current?.querySelector('.pet__rest:is(:hover, :focus)'))
        timer = window.setTimeout(hide, 500);
      else setVoice(null);
    };
    timer = window.setTimeout(hide, SPEECH_MS);
    return () => window.clearTimeout(timer);
  }, [voice]);

  const changeResting = (next) => {
    optionsRef.current = { ...optionsRef.current, isResting: next };
    setIsResting(next);
    saveResting(next);
  };

  const poke = () => {
    if (isResting) changeResting(false);
    speak(VOICES[pokesRef.current++ % VOICES.length]);
  };

  const rest = () => {
    changeResting(true);
    setVoice(null);
    touchRef.current.focus({ preventScroll: true });
  };

  return (
    <div ref={stageRef} className="pet-stage" data-pet>
      <div ref={petRef} className="pet">
        <button
          ref={touchRef}
          type="button"
          className="pet__touch"
          aria-label={isResting ? `${NUMUNUMU_TEXT}を起こす` : `${NUMUNUMU_TEXT}にさわる`}
          onClick={poke}
        >
          <PetFigure ref={figureRef} />
        </button>
        {isAsleep && !voice && (
          <span className="pet__zzz" aria-hidden="true">
            zzz…
          </span>
        )}
        <span role="status">{voice && <span className="pet__voice">{voice.text}</span>}</span>
        {voice && !isResting && (
          <button
            type="button"
            className="pet__rest"
            aria-label="ねる（ペットの動きを止める）"
            onClick={rest}
          >
            ねる
          </button>
        )}
      </div>
      {depth &&
        createPortal(
          <div ref={diverRef} className="pet-diver">
            <div>
              <PetFigure />
            </div>
          </div>,
          depth,
        )}
    </div>
  );
};

export default Pet;
