import React from 'react';
import { DEFAULT_DEPTH_SETTINGS } from '../utils/routeDepth';
import { DEFAULT_SPACE_SETTINGS } from '../utils/spaceView';

const Slider = ({ label, value, unit = '', min = 0, max, onChange }) => (
  <label className="mt-1 block">
    {label} {value.toFixed(1)}
    {unit}
    <input
      type="range"
      min={min}
      max={max}
      step="0.1"
      value={value}
      className="w-full"
      onChange={(event) => onChange(Number(event.target.value))}
    />
  </label>
);

/** 開発サーバーでだけ表示する、ページの移動と宇宙の調整パネル。 */
const DepthTuner = ({ settings, onChange }) => {
  const set = (name) => (value) => onChange({ ...settings, [name]: value });
  const setSpace = (name) => (value) =>
    onChange({ ...settings, space: { ...settings.space, [name]: value } });

  return (
    <details
      data-depth-tuner
      className="fixed bottom-24 left-3 z-[10000] w-52 border-2 border-black bg-white p-2 font-sans text-xs text-black md:bottom-3"
    >
      <summary className="cursor-pointer font-bold">見え方の調整（開発用）</summary>
      <p className="mt-2 font-bold">ページの移動</p>
      <Slider label="離れ方" value={settings.spread} max={6} onChange={set('spread')} />
      <Slider label="向きの乱れ" value={settings.turn} max={6} onChange={set('turn')} />
      <Slider label="高さのばらつき" value={settings.height} max={6} onChange={set('height')} />
      <Slider label="振り向く前に下がる量" value={settings.retreat} max={4} onChange={set('retreat')} />
      <Slider label="遠近の弱さ" value={settings.lens} min={0.2} max={5} onChange={set('lens')} />
      <Slider label="時間" unit="秒" value={settings.seconds} min={0.1} max={4} onChange={set('seconds')} />
      <Slider label="宇宙から引く長さ" value={settings.rewind} max={12} onChange={set('rewind')} />
      <p className="mt-2 font-bold">宇宙</p>
      <Slider label="点の粗さ" value={settings.space.grain} min={1} max={16} onChange={setSpace('grain')} />
      <Slider label="星" value={settings.space.stars} max={6} onChange={setSpace('stars')} />
      <Slider label="雲" value={settings.space.cloud} max={6} onChange={setSpace('cloud')} />
      <Slider label="回路" value={settings.space.circuit} max={6} onChange={setSpace('circuit')} />
      <Slider label="速さ" value={settings.space.speed} max={20} onChange={setSpace('speed')} />
      <button
        type="button"
        className="mt-1 underline"
        onClick={() => onChange({ ...DEFAULT_DEPTH_SETTINGS, space: DEFAULT_SPACE_SETTINGS })}
      >
        初期値に戻す
      </button>
    </details>
  );
};

export default DepthTuner;
