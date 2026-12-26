import { describe, expect, it } from 'vitest';
import { getBannerPose } from '../src/utils/spaceBanners.js';
import { getHoleSpaceView, getPageSpaceView, getRecede } from '../src/utils/spaceView.js';

const viewport = { width: 1280, height: 800 };
const hole = { x: 200, y: 120, width: 880, height: 552 };
const through = (progress) => getPageSpaceView({ move: 'through', progress, viewport, hole });
const returning = (progress) => getPageSpaceView({ move: 'return', progress, viewport });
const still = getPageSpaceView({ move: 'fade', progress: 1, viewport });

describe('宇宙の見え方', () => {
  it('壁の穴から見ていた宇宙が、そのまま裏ページへ続く', () => {
    const { center, travel, warp } = getHoleSpaceView(hole);
    expect(through(0)).toMatchObject({ center, travel });
    expect(through(0).warp).toBeCloseTo(warp);
  });

  it('着いたあとの見え方は、裏ページを直接開いたときと同じになる', () => {
    expect(through(1).center).toEqual(still.center);
    expect(through(1).travel).toBeCloseTo(still.travel);
    expect(through(1).warp).toBeCloseTo(still.warp);
    expect(returning(0)).toEqual(still);
  });

  it('戻るときは後ろ向きに引き続け、流れる信号は止まる前に消える', () => {
    const travels = [0, 0.2, 0.4, 0.6, 0.8, 1].map((progress) => returning(progress).travel);
    expect(travels).toEqual([...travels].sort((a, b) => b - a));
    expect(travels.at(-1)).toBeLessThan(travels[0]);
    expect(returning(0.3).warp).toBeGreaterThan(1);
    expect(returning(1).warp).toBeCloseTo(0);
  });

  it('穴の位置が分からないときも、画面の中央を見る', () => {
    const view = getPageSpaceView({ move: 'through', progress: 0, viewport });
    expect(view.center).toEqual([640, 400]);
  });

  it('浮かぶものは、穴を抜けると点から現れて、着くと元の大きさになる', () => {
    const appear = (progress) => getRecede({ move: 'through', progress }, 1);
    expect(appear(0)).toBe(0);
    expect(appear(0.5)).toBeGreaterThan(appear(0.2));
    expect(appear(1)).toBe(1);
  });

  it('戻るときは、近くに浮かぶものほど早く小さくなる', () => {
    const recede = (progress, nearness) => getRecede({ move: 'return', progress }, nearness);
    expect(recede(0, 1)).toBe(1);
    expect(recede(0.3, 1.6)).toBeLessThan(recede(0.3, 0.4));
    expect(recede(0.6, 1)).toBeLessThan(recede(0.3, 1));
    expect(getRecede({ move: 'fade', progress: 0.5 }, 1)).toBe(1);
  });
});

describe('宇宙に浮かぶバナー', () => {
  const count = 6;
  const place = (view, width, extra) =>
    Array.from({ length: count }, (_, index) =>
      getBannerPose({
        index,
        count,
        width,
        viewport: view,
        now: 0,
        seconds: 60,
        moving: { move: 'fade', progress: 1 },
        ...extra,
      }),
    );

  const SCREENS = [
    ['PC', { width: 1280, height: 800 }, 256],
    ['横に広い画面', { width: 2560, height: 1080 }, 256],
    ['タブレット', { width: 768, height: 1024 }, 256],
    ['スマホ', { width: 390, height: 844 }, 128],
    ['小さいスマホ', { width: 320, height: 568 }, 128],
  ];

  it.each(SCREENS)(
    '動きを減らす設定では、%sの画面からはみ出さず、互いに重ならない',
    (_name, view, width) => {
      const height = width / 4;
      for (const now of [0, 4000, 9000, 15000]) {
        const poses = place(view, width, { now, seconds: Infinity });
        for (const [index, a] of poses.entries()) {
          expect(a.scale).toBe(1);
          expect(Math.abs(a.x - view.width / 2)).toBeLessThanOrEqual((view.width - width) / 2 + 3);
          expect(Math.abs(a.y - view.height / 2)).toBeLessThanOrEqual((view.height - height) / 2);
          for (const b of poses.slice(index + 1))
            expect(Math.abs(a.x - b.x) >= width || Math.abs(a.y - b.y) >= height).toBe(true);
        }
      }
    },
  );

  /** バナーの絵が、画面に少しでもかかっているか。 */
  const isSeen = ({ x, y, turn }, view, width) => {
    const angle = (Math.abs(turn) * Math.PI) / 180;
    const halfX = (width * Math.cos(angle) + (width / 4) * Math.sin(angle)) / 2;
    const halfY = (width * Math.sin(angle) + (width / 4) * Math.cos(angle)) / 2;
    return x + halfX > 0 && x - halfX < view.width && y + halfY > 0 && y - halfY < view.height;
  };

  it.each(SCREENS)('%sでも、開いた直後は全部が画面の外にいる', (_name, view, width) => {
    // マウスを端に寄せて、視点がいちばんずれたときも見えない。
    const far = [view.width * 0.025, view.height * 0.025];
    for (const look of [[0, 0], far, far.map((value) => -value)])
      for (const now of [0, 4000, 9000, 15000])
        for (const pose of place(view, width, { now, look, seconds: 0 }))
          expect(isSeen(pose, view, width)).toBe(false);
  });

  it.each(SCREENS)(
    '%sで、止まらずに横切り続け、入れ替わりは画面の外で起きる',
    (_name, view, width) => {
      const STEP = 0.1;
      const SECONDS = 600;
      const at = (seconds) => place(view, width, { seconds, now: seconds * 1000 });
      let before = at(0);
      let few = 0;
      const crossed = Array(count).fill(0);
      const stayed = Array(count).fill(0);
      for (let seconds = STEP; seconds <= SECONDS; seconds += STEP) {
        const poses = at(seconds);
        for (const [index, pose] of poses.entries()) {
          const was = before[index];
          const moved = Math.hypot(pose.x - was.x, pose.y - was.y) / STEP;
          const isVisible = isSeen(pose, view, width);
          if (isVisible || isSeen(was, view, width))
            // 見えている間は、急に飛んだり、別の場所へ移ったりしない。
            expect(moved).toBeLessThan(Math.max(view.width, view.height) * 0.12);
          else if (moved > view.width * 0.5) crossed[index]++;
          stayed[index] = isVisible ? stayed[index] + STEP : 0;
          // 同じ所に居着かず、必ず外へ抜けていく。
          expect(stayed[index]).toBeLessThan(65);
        }
        if (seconds > 10 && poses.filter((pose) => isSeen(pose, view, width)).length < 2) few++;
        before = poses;
      }
      expect(Math.min(...crossed)).toBeGreaterThan(5);
      // 背景が空っぽに見える時間は、ほとんどない。
      expect((few * STEP) / SECONDS).toBeLessThan(0.02);
    },
  );

  it('穴を抜けている間も、奥から近づいてこない', () => {
    const scales = [0, 0.3, 0.7, 1].flatMap((progress) =>
      place(viewport, 256, { seconds: 2, moving: { move: 'through', progress } }).map(
        ({ scale }) => scale,
      ),
    );
    expect(new Set(scales)).toEqual(new Set([1]));
  });

  it('漂ってくる途中で戻っても、ほかのものより後から遠ざかる', () => {
    const going = (progress, seconds) =>
      place(viewport, 256, { seconds, moving: { move: 'return', progress } })[0].scale;
    expect(going(0.3, 2)).toBeLessThan(going(0, 2));
    expect(going(0.3, 2)).toBeGreaterThan(getRecede({ move: 'return', progress: 0.3 }, 0.4));
    expect(going(1, 60)).toBeLessThan(0.1);
  });
});
