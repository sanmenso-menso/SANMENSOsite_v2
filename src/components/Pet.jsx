import React, { useEffect, useRef, useState } from 'react';
import { useReducedMotion } from 'framer-motion';
import { PET_DRAWING } from '../data/petDrawing';
import { NUMUNUMU_TEXT, useNumunumu } from '../NumunumuContext';
import { createAnimationLoop } from '../utils/animation-loop';
import { HEADROOM, createPetState, getPetPose, startJump, stepPet } from '../utils/petBrain';
import { redrawLine } from '../utils/petLines';
import { findPetObstacles } from '../utils/petObstacles';
import './Pet.css';

const VOICES = ['ぬむ！', 'ぬむぬむ', 'とんかつ'];
const SPEECH_MS = 4000;
const SCAN_SECONDS = 0.15;
const LINE_VARIANTS = 3;
const LINE_FPS = 6;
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

const { viewBox, ground, eyes, closedEyes, tongue, tail } = PET_DRAWING;

const Lines = ({ lines }) =>
  lines.map((line) => <path key={line} className="pet__line" d={line} data-line={line} />);

/**
 * メニューの上に住む、ぬむぬむとんかつ。NavigationDockの中に置く。
 * 絵は data/petDrawing.js、行動は utils/petBrain.js、避けるものは utils/petObstacles.js が決める。
 */
const Pet = ({ isRunning = false }) => {
  const isStill = Boolean(useReducedMotion());
  const { isNumunumuMode } = useNumunumu();
  const [isResting, setIsResting] = useState(readResting);
  const [voice, setVoice] = useState(null);
  const [isAsleep, setIsAsleep] = useState(false);
  const stageRef = useRef(null);
  const petRef = useRef(null);
  const touchRef = useRef(null);
  const bodyRef = useRef(null);
  const eyesRef = useRef(null);
  const closedEyesRef = useRef(null);
  const tongueRef = useRef(null);
  const tailRef = useRef(null);
  const stateRef = useRef(null);
  const pokesRef = useRef(0);
  const optionsRef = useRef({ isRunning, isResting, isStill });

  useEffect(() => {
    optionsRef.current = { isRunning, isResting, isStill };
  }, [isRunning, isResting, isStill]);

  useEffect(() => {
    let pointer = null;
    let obstacles = [];
    let scanTime = SCAN_SECONDS;
    let lineVariant = 0;
    const lines = [...petRef.current.querySelectorAll('[data-line]')].map((element) => ({
      element,
      variants: Array.from({ length: LINE_VARIANTS }, (_, seed) =>
        redrawLine(element.dataset.line, seed),
      ),
    }));
    const follow = (event) => {
      pointer = { x: event.clientX, y: event.clientY };
    };

    const draw = (elapsed, now) => {
      const root = document.getElementById('root');
      // 作品の詳細などを開いている間は、裏で動かない。
      if (root?.inert) return;
      const dt = elapsed / 1000;
      const seconds = now / 1000;
      const options = optionsRef.current;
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
      stateRef.current ??= createPetState(stage.maxX);

      scanTime += dt;
      if (scanTime >= SCAN_SECONDS && !options.isRunning) {
        scanTime = 0;
        const area = {
          left: box.left,
          right: box.right,
          top: box.bottom - petHeight * (1 + HEADROOM) - 10,
          bottom: box.bottom,
        };
        const layer = document.querySelector('[data-route-layer="current"]');
        obstacles = findPetObstacles(layer, area).map((rect) => ({
          left: rect.left - box.left,
          right: rect.right - box.left,
          low: box.bottom - rect.bottom,
          high: box.bottom - rect.top,
        }));
      }

      const state = stepPet(stateRef.current, dt, {
        ...options,
        stage,
        obstacles,
        isFocused: petRef.current.querySelector(':focus-visible') !== null,
      });
      stateRef.current = state;
      const pose = getPetPose(state, seconds, options);

      const pet = petRef.current;
      const y = petHeight - state.rise - pose.lift * petHeight;
      pet.style.transform = `translate(${state.x.toFixed(1)}px, ${y.toFixed(1)}px)`;
      pet.style.visibility = state.rise > 0 ? 'visible' : 'hidden';
      pet.dataset.side = state.x + petWidth / 2 > box.width / 2 ? 'right' : 'left';
      pet.dataset.petMode = options.isRunning ? 'run' : state.mode;
      bodyRef.current.setAttribute(
        'transform',
        `rotate(${pose.spin.toFixed(1)} 540 620) translate(${ground.x} ${ground.y}) ` +
          `scale(${pose.scaleX.toFixed(3)} ${pose.scaleY.toFixed(3)}) ` +
          `translate(${-ground.x} ${-ground.y})`,
      );

      eyesRef.current.style.display = pose.isAsleep ? 'none' : '';
      closedEyesRef.current.style.display = pose.isAsleep ? '' : 'none';
      if (!options.isStill && !pose.isAsleep) {
        const faceX = box.left + state.x + petWidth / 2;
        const faceY = box.bottom - state.rise + petHeight * 0.45;
        const look =
          pointer && state.mode !== 'walk' && !options.isRunning
            ? Math.atan2(pointer.y - faceY, pointer.x - faceX)
            : state.facing > 0
              ? 0
              : Math.PI;
        const isBlinking = seconds % 2.7 < 0.13;
        eyesRef.current.setAttribute(
          'transform',
          `translate(${(Math.cos(look) * 34).toFixed(1)} ${(Math.sin(look) * 26 + eyes.center.y).toFixed(1)}) ` +
            `scale(1 ${isBlinking ? 0.12 : 1}) translate(0 ${-eyes.center.y})`,
        );
      }
      tongueRef.current.setAttribute(
        'transform',
        `rotate(${(pose.wag * 7).toFixed(1)} ${tongue.pivot.x} ${tongue.pivot.y})`,
      );
      tailRef.current?.setAttribute(
        'transform',
        `rotate(${(pose.wag * 12).toFixed(1)} ${tail.pivot.x} ${tail.pivot.y})`,
      );

      const variant =
        options.isStill || state.mode === 'rest'
          ? 0
          : Math.floor(seconds * LINE_FPS) % LINE_VARIANTS;
      if (variant !== lineVariant) {
        lineVariant = variant;
        for (const { element, variants } of lines) element.setAttribute('d', variants[variant]);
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
  }, []);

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
      // 「おやすみ」を押そうとしている間は消さない。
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
          <svg
            viewBox={`${viewBox.x} ${viewBox.y} ${viewBox.width} ${viewBox.height}`}
            aria-hidden="true"
          >
            <g ref={bodyRef}>
              {tail && (
                <g ref={tailRef}>
                  <Lines lines={tail.lines} />
                </g>
              )}
              <path className="pet__outline" d={PET_DRAWING.outline} />
              <Lines lines={PET_DRAWING.lines} />
              <g ref={eyesRef}>
                <Lines lines={eyes.lines} />
              </g>
              <g ref={closedEyesRef} style={{ display: 'none' }}>
                <Lines lines={closedEyes.lines} />
              </g>
              <g ref={tongueRef}>
                <Lines lines={tongue.lines} />
              </g>
            </g>
          </svg>
        </button>
        {isAsleep && !voice && (
          <span className="pet__zzz" aria-hidden="true">
            zzz…
          </span>
        )}
        <div className="pet__speech">
          <span role="status">{voice && <span className="pet__voice">{voice.text}</span>}</span>
          {voice && !isResting && (
            <button type="button" className="pet__rest" onClick={rest}>
              おやすみ
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

export default Pet;
